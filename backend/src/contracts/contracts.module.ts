import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ContractsController } from './contracts.controller';

@Module({
  imports: [JwtModule.register({})],
  controllers: [ContractsController],
})
export class ContractsModule {}
