export interface PlayerExternalData {
  idP: number;
  cpfP?: string;
  nameP?: string;
  emailP?: string;
  phoneP?: string;
  statusP: number;
  sendmailP: number;
  createdatP: Date;
}

export interface BranchEventRow {
  event_name: string | null;
}
