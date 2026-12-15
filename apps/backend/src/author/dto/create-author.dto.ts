import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateAuthorDto {
  @ApiProperty({ example: 'AuthoFirstName', description: 'Author First Name' })
  @IsString()
  @IsNotEmpty()
  readonly firstName: string;

  @ApiProperty({ example: 'AuthoLastName', description: 'Author Last Name' })
  @IsString()
  @IsNotEmpty()
  readonly lastName: string;
}
