import { createClient } from '@supabase/supabase-js';
import { hash } from 'bcryptjs';
import { randomBytes } from 'crypto';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

// 16-char URL-safe password (~96 bits of entropy — enough to resist offline
// attack on a bcrypt hash for any realistic threat model).
function generatePassword(): string {
  return randomBytes(12).toString('base64url');
}

async function seedAdmin() {
  const email = process.env.ADMIN_SEED_EMAIL ?? 'admin@moema.com';
  const password = process.env.ADMIN_SEED_PASSWORD ?? generatePassword();

  console.log('🔐 Creating/resetting admin user...\n');
  
  // Hash the password
  const passwordHash = await hash(password, 10);
  
  // Check if AdminUser table exists, if not create it
  const { error: tableCheckError } = await supabase
    .from('AdminUser')
    .select('id')
    .limit(1);
  
  if (tableCheckError && tableCheckError.message.includes('does not exist')) {
    console.log('📋 Table AdminUser not found. Please create it first in Supabase SQL Editor:\n');
    console.log(`
CREATE TABLE IF NOT EXISTS "AdminUser" (
  "id" UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  "email" TEXT UNIQUE NOT NULL,
  "name" TEXT,
  "passwordHash" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "updatedAt" TIMESTAMPTZ DEFAULT now()
);
    `);
    console.log('Run the SQL above, then run this script again.');
    return;
  }

  // Upsert admin user (insert or update if exists)
  const { data, error } = await supabase
    .from('AdminUser')
    .upsert(
      {
        email,
        passwordHash,
      },
      { onConflict: 'email' }
    )
    .select();

  if (error) {
    console.error('❌ Error creating admin:', error.message);
    return;
  }

  console.log('✅ Admin user created/updated successfully!');
  console.log(`   Email:    ${email}`);
  console.log(`   Password: ${password}`);
  console.log(`   Data:`, data);
  console.log('\n⚠️  Copy the password NOW — it will not be shown again.');
  console.log('   Log in and change it immediately via Admin → Settings.');
}

seedAdmin().catch(console.error);
