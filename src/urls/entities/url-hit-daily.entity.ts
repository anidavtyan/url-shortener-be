import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'url_hit_daily' })
export class UrlHitDaily {
  @PrimaryColumn({ type: 'bigint', unique: true })
  urlId!: string;

  @PrimaryColumn({ type: 'date' })
  day!: string;

  @Column({ type: 'integer', default: 0 })
  hits!: number;
}
