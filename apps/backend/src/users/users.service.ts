import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findOneBy({ email });
  }

  findById(id: string): Promise<User | null> {
    return this.usersRepository.findOneBy({ id });
  }

  async create(email: string, passwordHash: string): Promise<User> {
    const user = this.usersRepository.create({ email, passwordHash });
    return this.usersRepository.save(user);
  }

  async replacePassword(id: string, oldHash: string, version: number, newHash: string): Promise<boolean> {
    const result = await this.usersRepository.update({ id, passwordHash: oldHash, authVersion: version }, { passwordHash: newHash, authVersion: version + 1 });
    return result.affected === 1;
  }

  async recordOnboarding(id: string, termsVersion?: string): Promise<void> {
    const query = this.usersRepository.createQueryBuilder().update(User).where('id = :id', { id });
    const onboardingSeenAt = () => 'COALESCE(onboarding_seen_at, CURRENT_TIMESTAMP)';
    if (termsVersion === undefined) {
      await query.set({ onboardingSeenAt }).execute();
      return;
    }
    await query.set({
      onboardingSeenAt,
      termsVersion,
      termsAcceptedAt: () => 'CASE WHEN terms_version = :accepted THEN terms_accepted_at ELSE CURRENT_TIMESTAMP END',
    }).setParameter('accepted', termsVersion).execute();
  }
}
