import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAccessGuard } from '../auth/jwt-access.guard';
import { ContractsController } from './contracts.controller';
import { ContractDocumentService } from './contract-document.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [ContractsController],
  providers: [JwtAccessGuard, ContractDocumentService],
})
export class ContractsModule {}
