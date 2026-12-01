import { generateRecoveryCodes, hashSecret } from '../src/modules/admin-auth/crypto';
import { createSupabaseAdminAccountRepo } from '../src/modules/admin-auth/service';

async function main() {
  const username = process.env.ROOT_ADMIN_USERNAME?.trim();
  const password = process.env.ROOT_ADMIN_PASSWORD;

  if (!username || !password) {
    throw new Error('ROOT_ADMIN_USERNAME and ROOT_ADMIN_PASSWORD must be set');
  }

  if (password.length < 8) {
    throw new Error('ROOT_ADMIN_PASSWORD must be at least 8 characters long');
  }

  const repo = createSupabaseAdminAccountRepo();
  const existingRoot = await repo.findRootAdmin();

  if (existingRoot) {
    console.log(
      `Root admin "${existingRoot.username}" (${existingRoot.id}) already exists. Skipping seed.`,
    );
    return;
  }

  const passwordHash = await hashSecret(password);
  const root = await repo.createAdmin({
    username,
    passwordHash,
    isRoot: true,
    isActive: true,
  });

  const { plainCodes, hashes } = await generateRecoveryCodes(8);
  await repo.replaceRecoveryCodes(root.id, hashes);

  console.log(`Seeded immutable Root Admin "${root.username}" (${root.id}).`);
  console.log('Store these 8 one-time recovery codes offline for handover (shown once):');
  plainCodes.forEach((code, index) => {
    console.log(`  ${index + 1}. ${code}`);
  });
}

main().catch((error) => {
  console.error('Failed to seed root admin:', error);
  process.exitCode = 1;
});
