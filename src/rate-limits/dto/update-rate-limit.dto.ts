import { PartialType } from '@nestjs/swagger';
import { CreateRateLimitDto } from './create-rate-limit.dto';

export class UpdateRateLimitDto extends PartialType(CreateRateLimitDto) {}
