import { IsOptional, IsString, IsUrl, Length, Matches } from 'class-validator';
export class CreateShortUrlDto {
  @IsUrl({
    require_protocol: true,
    require_tld: true,
    allow_underscores: false,
  })
  url!: string;

  @IsOptional()
  @IsString()
  @Length(4)
  @Matches(/^[a-zA-Z0-9-_]+$/)
  customSlug?: string;
}
