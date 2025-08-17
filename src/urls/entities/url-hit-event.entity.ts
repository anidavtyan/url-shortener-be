import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'url_hit_event' })
export class UrlHitEvent {
  @PrimaryColumn({ type: 'text' })
  eventId!: string;

  @Column({ type: 'bigint' })
  urlId!: string;

  @Column({ type: 'date' })
  day!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
