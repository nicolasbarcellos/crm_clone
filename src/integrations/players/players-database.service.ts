import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createPool, Pool, RowDataPacket } from 'mysql2/promise';
import { BranchEventRow, PlayerExternalData } from './interfaces/player.interface';

type PlayerRow = PlayerExternalData & RowDataPacket;
type BranchEventRowPacket = BranchEventRow & RowDataPacket;
type PlayerIdRow = RowDataPacket & { playeridP: string | number | null };
type PlayerContactRow = RowDataPacket & {
  playeridP: string | number | null;
  emailP: string | null;
  phoneP: string | null;
};

type ParsedWhereClause = {
  clause: string;
  values: any[];
};

@Injectable()
export class PlayersDatabaseService implements OnModuleInit, OnModuleDestroy {
  private pool: Pool;

  private readonly allowedAudienceFields = new Set([
    'idP',
    'cpfP',
    'nameP',
    'emailP',
    'phoneP',
    'sendmailP',
    'createdatP',
    'lastDepositP',
    'utm_source',
  ]);

  private ensurePool(): void {
    if (this.pool) {
      return;
    }

    const externalDatabaseUrl = process.env.EXTERNAL_DATABASE_URL;

    if (!externalDatabaseUrl) {
      throw new Error('EXTERNAL_DATABASE_URL is not defined');
    }

    this.pool = createPool({
      uri: externalDatabaseUrl,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });
  }

  onModuleInit() {
    this.ensurePool();
  }

  async onModuleDestroy() {
    if (this.pool) {
      await this.pool.end();
    }
  }

  async fetchPlayers(rules: any, limit: number = 1000): Promise<PlayerExternalData[]> {
    this.ensurePool();

    const clauses: string[] = [];
    const values: any[] = [];
    const safeRules = rules && typeof rules === 'object' ? rules : {};

    for (const [column, value] of Object.entries(safeRules)) {
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(column)) {
        continue;
      }

      if (value === undefined) {
        continue;
      }

      if (value === null) {
        clauses.push(`\`${column}\` IS NULL`);
        continue;
      }

      if (Array.isArray(value)) {
        if (value.length === 0) {
          continue;
        }

        const placeholders = value.map(() => '?').join(', ');
        clauses.push(`\`${column}\` IN (${placeholders})`);
        values.push(...value);
        continue;
      }

      if (typeof value === 'object') {
        continue;
      }

      clauses.push(`\`${column}\` = ?`);
      values.push(value);
    }

    const normalizedLimit =
      Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 1000;
    const whereClause = clauses.length > 0 ? ` WHERE ${clauses.join(' AND ')}` : '';
    const sql = `SELECT * FROM players_cpf${whereClause} LIMIT ${normalizedLimit}`;

    const [rows] = await this.pool.execute<PlayerRow[]>(sql, values);
    return rows;
  }

  async fetchDistinctBranchEventNames(): Promise<string[]> {
    this.ensurePool();

    const sql = `
      SELECT DISTINCT event_name
      FROM vip.branch_io_data
      WHERE event_name IS NOT NULL
        AND event_name <> ''
    `;

    const [rows] = await this.pool.execute<BranchEventRowPacket[]>(sql);

    return rows
      .map((row) => row.event_name?.trim() ?? '')
      .filter((eventName) => eventName.length > 0);
  }

  async getPlayersFromAudienceRules(rules: any): Promise<Array<string | number>> {
    this.ensurePool();

    const { clause, values } = this.buildWhereClauseFromAudienceRules(rules);
    const whereClause = clause.length > 0 ? ` WHERE ${clause}` : '';
    const sql = `SELECT DISTINCT playeridP FROM players_cpf${whereClause}`;

    const [rows] = await this.pool.execute<PlayerIdRow[]>(sql, values);

    return rows
      .map((row) => row.playeridP)
      .filter((playerId): playerId is string | number => playerId !== null && playerId !== undefined);
  }

  async countPlayersByAudienceRules(rules: any): Promise<number> {
    this.ensurePool();
    const { clause, values } = this.buildWhereClauseFromAudienceRules(rules);
    const whereClause = clause.length > 0 ? ` WHERE ${clause}` : '';
    const sql = `SELECT COUNT(DISTINCT playeridP) AS total FROM players_cpf${whereClause}`;
    const [rows] = await this.pool.execute<(RowDataPacket & { total: number })[]>(sql, values);
    return Number(rows[0]?.total ?? 0);
  }

  async checkPlayerEligibility(playerId: number, rules: any): Promise<boolean> {
    this.ensurePool();
    const { clause, values } = this.buildWhereClauseFromAudienceRules(rules);
    const whereClause = clause.length > 0
      ? ` WHERE playeridP = ? AND (${clause})`
      : ' WHERE playeridP = ?';
    const sql = `SELECT COUNT(*) AS total FROM players_cpf${whereClause}`;
    const allValues = clause.length > 0 ? [playerId, ...values] : [playerId];
    const [rows] = await this.pool.execute<(RowDataPacket & { total: number })[]>(sql, allValues);
    return Number(rows[0]?.total ?? 0) > 0;
  }

  async getPlayersContactInfo(
    playerIds: string[],
  ): Promise<Record<string, { emailP: string | null; phoneP: string | null }>> {
    this.ensurePool();

    const normalizedIds = [...new Set(playerIds.map((playerId) => playerId.trim()).filter((playerId) => playerId.length > 0))];
    if (normalizedIds.length === 0) {
      return {};
    }

    const placeholders = normalizedIds.map(() => '?').join(', ');
    const sql = `
      SELECT playeridP, emailP, phoneP
      FROM players_cpf
      WHERE playeridP IN (${placeholders})
    `;

    const [rows] = await this.pool.execute<PlayerContactRow[]>(sql, normalizedIds);
    const contactInfoByPlayerId: Record<string, { emailP: string | null; phoneP: string | null }> = {};

    for (const row of rows) {
      if (row.playeridP === null || row.playeridP === undefined) {
        continue;
      }

      const playerId = String(row.playeridP);
      contactInfoByPlayerId[playerId] = {
        emailP: row.emailP,
        phoneP: row.phoneP,
      };
    }

    return contactInfoByPlayerId;
  }

  private buildWhereClauseFromAudienceRules(rules: any): ParsedWhereClause {
    if (!rules || typeof rules !== 'object') {
      return { clause: '', values: [] };
    }

    if (!Array.isArray(rules.conditions)) {
      const singleCondition = this.buildConditionClause(rules);
      return singleCondition ?? { clause: '', values: [] };
    }

    const logicalOperator = this.normalizeLogicalOperator(rules.operator);
    const fragments: string[] = [];
    const values: any[] = [];

    for (const condition of rules.conditions) {
      if (!condition || typeof condition !== 'object') {
        continue;
      }

      const parsedCondition = Array.isArray(condition.conditions)
        ? this.buildWhereClauseFromAudienceRules(condition)
        : this.buildConditionClause(condition);

      if (!parsedCondition || parsedCondition.clause.length === 0) {
        continue;
      }

      fragments.push(Array.isArray(condition.conditions) ? `(${parsedCondition.clause})` : parsedCondition.clause);
      values.push(...parsedCondition.values);
    }

    if (fragments.length === 0) {
      return { clause: '', values: [] };
    }

    return {
      clause: fragments.join(` ${logicalOperator} `),
      values,
    };
  }

  private buildConditionClause(condition: any): ParsedWhereClause | null {
    if (!condition || typeof condition !== 'object') {
      return null;
    }

    const normalizedType = typeof condition.type === 'string'
      ? condition.type.toLowerCase()
      : 'field';

    if (normalizedType === 'event') {
      return this.buildEventConditionClause(condition);
    }

    const field = this.extractFieldName(condition);
    if (field === 'statusP') {
      return this.buildPlayerActivityConditionClause(condition);
    }

    return this.buildFieldConditionClause(condition);
  }

  private buildFieldConditionClause(condition: any): ParsedWhereClause | null {
    const field = this.extractFieldName(condition);
    if (!field || !this.allowedAudienceFields.has(field)) {
      return null;
    }

    const operator = typeof condition.operator === 'string'
      ? condition.operator.toLowerCase()
      : 'equals';
    const value = condition.value;

    switch (operator) {
      case 'equals': {
        if (value === null) {
          return { clause: `\`${field}\` IS NULL`, values: [] };
        }

        if (value === undefined) {
          return null;
        }

        return { clause: `\`${field}\` = ?`, values: [value] };
      }

      case 'not_equals': {
        if (value === null) {
          return { clause: `\`${field}\` IS NOT NULL`, values: [] };
        }

        if (value === undefined) {
          return null;
        }

        return { clause: `\`${field}\` != ?`, values: [value] };
      }

      case 'greater_than': {
        if (value === undefined || value === null) {
          return null;
        }

        return { clause: `\`${field}\` > ?`, values: [value] };
      }

      case 'contains': {
        if (value === undefined || value === null) {
          return null;
        }

        return {
          clause: `\`${field}\` LIKE ?`,
          values: [`%${String(value)}%`],
        };
      }

      case 'before': {
        if (value === undefined || value === null) {
          return null;
        }
        return { clause: `\`${field}\` < ?`, values: [value] };
      }

      case 'after': {
        if (value === undefined || value === null) {
          return null;
        }
        return { clause: `\`${field}\` > ?`, values: [value] };
      }

      case 'nos_ultimos': {
        const amount = typeof value === 'number' && Number.isInteger(value) && value > 0
          ? value
          : null;

        const ALLOWED_UNITS: Record<string, string> = {
          dias: 'DAY',
          semanas: 'WEEK',
          meses: 'MONTH',
        };

        const unit = typeof condition.unit === 'string'
          ? ALLOWED_UNITS[condition.unit.toLowerCase()]
          : undefined;

        if (amount === null || !unit) {
          return null;
        }

        return {
          clause: `\`${field}\` >= DATE_SUB(NOW(), INTERVAL ? ${unit})`,
          values: [amount],
        };
      }

      default:
        return null;
    }
  }

  private buildPlayerActivityConditionClause(condition: any): ParsedWhereClause | null {
    const operator = typeof condition.operator === 'string'
      ? condition.operator.toLowerCase()
      : '';
    const value = condition.value;

    const subquery = 'SELECT player_system_id FROM vip.branch_io_data WHERE updated_at';

    if (operator === 'nos_ultimos') {
      const amount = typeof value === 'number' && Number.isInteger(value) && value > 0
        ? value
        : null;

      const ALLOWED_UNITS: Record<string, string> = {
        dias: 'DAY',
        semanas: 'WEEK',
        meses: 'MONTH',
      };

      const unit = typeof condition.unit === 'string'
        ? ALLOWED_UNITS[condition.unit.toLowerCase()]
        : undefined;

      if (amount === null || !unit) {
        return null;
      }

      return {
        clause: `\`playeridP\` IN (${subquery} >= DATE_SUB(NOW(), INTERVAL ? ${unit}))`,
        values: [amount],
      };
    }

    if (operator === 'before') {
      if (value === undefined || value === null) {
        return null;
      }
      return {
        clause: `\`playeridP\` IN (${subquery} < ?)`,
        values: [value],
      };
    }

    if (operator === 'after') {
      if (value === undefined || value === null) {
        return null;
      }
      return {
        clause: `\`playeridP\` IN (${subquery} > ?)`,
        values: [value],
      };
    }

    return null;
  }

  private buildEventConditionClause(condition: any): ParsedWhereClause | null {
    let operator = typeof condition.operator === 'string'
      ? condition.operator.toLowerCase()
      : '';

    if (!operator && typeof condition.converted === 'boolean') {
      operator = condition.converted ? 'converted' : 'not_converted';
    }

    const eventName = this.extractEventName(condition);
    if (!eventName) {
      return null;
    }

    if (operator === 'converted') {
      return {
        clause: '`playeridP` IN (SELECT player_system_id FROM vip.branch_io_data WHERE event_name = ?)',
        values: [eventName],
      };
    }

    if (operator === 'not_converted') {
      return {
        clause: '`playeridP` NOT IN (SELECT player_system_id FROM vip.branch_io_data WHERE event_name = ?)',
        values: [eventName],
      };
    }

    return null;
  }

  private extractFieldName(condition: any): string | null {
    if (typeof condition.field === 'string' && condition.field.length > 0) {
      return condition.field;
    }

    if (typeof condition.name === 'string' && condition.name.length > 0) {
      return condition.name;
    }

    return null;
  }

  private extractEventName(condition: any): string | null {
    const rawName =
      typeof condition.name === 'string'
        ? condition.name
        : typeof condition.eventName === 'string'
          ? condition.eventName
          : typeof condition.value === 'string'
            ? condition.value
            : null;

    const normalizedName = rawName?.trim() ?? '';
    return normalizedName.length > 0 ? normalizedName : null;
  }

  private normalizeLogicalOperator(operator: unknown): 'AND' | 'OR' {
    return typeof operator === 'string' && operator.toUpperCase() === 'OR'
      ? 'OR'
      : 'AND';
  }
}
