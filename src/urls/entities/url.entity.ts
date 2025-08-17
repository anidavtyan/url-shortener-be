import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

@Entity({ name: 'urls' })
@Unique(['slug'])
export class Url {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ type: 'text' })
  slug!: string;

  @Column({ type: 'text' })
  targetUrl!: string;

  @Column({ type: 'integer', default: 0 })
  hits: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  expireAt!: Date | null;

  @Index()
  @Column({ type: 'text', nullable: true })
  createdBy!: string | null;
}
