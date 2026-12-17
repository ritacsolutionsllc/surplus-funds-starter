import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import crypto from 'crypto';

// API Key format: sk_live_<random> or sk_test_<random>
export const API_KEY_PREFIX = 'sk_';

export interface AgencyAuthResult {
  agency: {
    id: string;
    name: string;
    slug: string;
    plan: string;
    allowed_states: string[];
    credits_balance: number;
    webhook_url: string | null;
    webhook_secret: string | null;
  };
  apiKey: {
    id: string;
    name: string;
    rate_limit_rpm: number;
    rate_limit_rpd: number;
  };
}

export async function authenticateApiKey(request: NextRequest): Promise<AgencyAuthResult | null> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const apiKey = authHeader.slice(7); // Remove "Bearer "
  if (!apiKey.startsWith(API_KEY_PREFIX)) {
    return null;
  }

  const admin = createAdminClient();

  // Extract prefix for lookup (first 12 chars after sk_)
  const keyPrefix = apiKey.slice(0, 12);

  const { data: keyData, error } = await admin
    .from('api_keys')
    .select(`
      id,
      agency_id,
      key_hash,
      key_prefix,
      name,
      rate_limit_rpm,
      rate_limit_rpd,
      revoked_at,
      expires_at,
      agencies!inner (
        id,
        name,
        slug,
        plan,
        allowed_states,
        credits_balance,
        webhook_url,
        webhook_secret,
        status
      )
    `)
    .eq('key_prefix', keyPrefix)
    .is('revoked_at', null)
    .single();

  if (error || !keyData) {
    return null;
  }

  // Verify key hash (bcrypt would be better, but using simple hash for demo)
  // In production: use bcrypt.compare(apiKey, keyData.key_hash)
  const expectedHash = crypto.createHash('sha256').update(apiKey).digest('hex');
  if (keyData.key_hash !== expectedHash) {
    return null;
  }

  // Check expiry
  if (keyData.expires_at && new Date(keyData.expires_at) < new Date()) {
    return null;
  }

  const agency = keyData.agencies as any;
  if (agency.status !== 'active') {
    return null;
  }

  return {
    agency: {
      id: agency.id,
      name: agency.name,
      slug: agency.slug,
      plan: agency.plan,
      allowed_states: agency.allowed_states ?? [],
      credits_balance: agency.credits_balance,
      webhook_url: agency.webhook_url,
      webhook_secret: agency.webhook_secret,
    },
    apiKey: {
      id: keyData.id,
      name: keyData.name,
      rate_limit_rpm: keyData.rate_limit_rpm,
      rate_limit_rpd: keyData.rate_limit_rpd,
    },
  };
}

export async function checkRateLimit(
  apiKeyId: string,
  rpm: number,
  rpd: number
): Promise<{ allowed: boolean; remainingRpm: number; remainingRpd: number; resetAt: Date }> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc('check_rate_limit', {
    p_api_key_id: apiKeyId,
    p_rpm: rpm,
    p_rpd: rpd,
  });

  if (error || !data || data.length === 0) {
    return { allowed: false, remainingRpm: 0, remainingRpd: 0, resetAt: new Date() };
  }

  const result = data[0];
  return {
    allowed: result.allowed,
    remainingRpm: result.remaining_rpm,
    remainingRpd: result.remaining_rpd,
    resetAt: new Date(result.reset_at),
  };
}

export function createRateLimitHeaders(
  remainingRpm: number,
  remainingRpd: number,
  resetAt: Date
): Record<string, string> {
  return {
    'X-RateLimit-Limit-Minute': String(60), // default, override per key
    'X-RateLimit-Remaining-Minute': String(Math.max(0, remainingRpm)),
    'X-RateLimit-Limit-Day': String(1000),
    'X-RateLimit-Remaining-Day': String(Math.max(0, remainingRpd)),
    'X-RateLimit-Reset': String(Math.ceil(resetAt.getTime() / 1000)),
  };
}

export function verifyWebhookSignature(
  payload: string,
  signature: string,
  secret: string
): boolean {
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
  
  return crypto.timingSafeEqual(
    Buffer.from(signature, 'hex'),
    Buffer.from(expectedSignature, 'hex')
  );
}

export async function queueWebhookEvent(
  agencyId: string,
  eventType: string,
  payload: Record<string, unknown>
): Promise<void> {
  const admin = createAdminClient();
  await admin.from('agency_webhook_events').insert({
    agency_id: agencyId,
    event_type: eventType,
    payload: payload as any,
    status: 'pending',
  });
}