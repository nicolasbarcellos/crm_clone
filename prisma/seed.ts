import { PrismaClient, CampaignType } from '@prisma/client';

const prisma = new PrismaClient();

export async function seedRateLimits() {
  console.log('🌱 Seeding RateLimit configurations...');

  const rateLimits = [
    {
      type: CampaignType.EMAIL,
      channel: 'EMAIL',
      maxPerSecond: 14,
      maxPerMinute: 840,
      maxPerDay: 200,
      awsRegion: 'us-east-1',
      isSandbox: true,
      isActive: true,
    },
    {
      type: CampaignType.SMS,
      channel: 'SMS',
      maxPerSecond: 100,
      maxPerMinute: 6000,
      maxPerDay: 10000,
      awsRegion: 'us-east-1',
      isSandbox: false,
      isActive: true,
    },
    {
      type: CampaignType.PUSH,
      channel: 'PUSH',
      maxPerSecond: 200,
      maxPerMinute: 12000,
      maxPerDay: 100000,
      awsRegion: 'us-east-1',
      isSandbox: false,
      isActive: true,
    },
  ];

  let seededCount = 0;

  for (const rateLimit of rateLimits) {
    try {
      await prisma.rateLimit.create({
        data: rateLimit,
      });
      seededCount++;
      console.log(`✅ Created RateLimit for ${rateLimit.type} (Sandbox: ${rateLimit.isSandbox})`);
    } catch (error) {
      if (error.code === 'P2002') {
        console.log(`⚠️  RateLimit for ${rateLimit.type} (Sandbox: ${rateLimit.isSandbox}) already exists, skipping...`);
      } else {
        throw error;
      }
    }
  }

  console.log(`✅ Seeded ${seededCount}/${rateLimits.length} new RateLimit configurations`);
}

async function main() {
  try {
    await seedRateLimits();
  } catch (error) {
    console.error('Error seeding rate limits:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main();
}
