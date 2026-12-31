import { Injectable } from '@nestjs/common';
import { CustomerDto } from '@gestion/shared';
import { DomainError } from '../common/errors';
import { customerToDto } from '../common/serialize';
import { PrismaService } from '../prisma/prisma.service';
import { CustomersCore } from './customers.core';
import { CreateCustomerDto, UpdateCustomerDto } from './dto';

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly core: CustomersCore,
  ) {}

  async list(shopId: string): Promise<CustomerDto[]> {
    const customers = await this.prisma.customer.findMany({ where: { shopId }, orderBy: { name: 'asc' } });
    return customers.map(customerToDto);
  }

  async get(shopId: string, id: string): Promise<CustomerDto> {
    const customer = await this.prisma.customer.findFirst({ where: { id, shopId } });
    if (!customer) throw new DomainError(404, 'customer_not_found', 'Client introuvable.');
    return customerToDto(customer);
  }

  async create(shopId: string, dto: CreateCustomerDto): Promise<CustomerDto> {
    const customer = await this.prisma.$transaction((tx) => this.core.create(tx, shopId, dto));
    return customerToDto(customer);
  }

  async update(shopId: string, id: string, dto: UpdateCustomerDto): Promise<CustomerDto> {
    const customer = await this.prisma.$transaction((tx) =>
      this.core.update(tx, shopId, { id, name: dto.name, phone: dto.phone ?? null, address: dto.address ?? null }),
    );
    return customerToDto(customer);
  }
}
