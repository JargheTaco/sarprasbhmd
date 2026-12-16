import { supabaseAdmin } from '@/lib/supabase';

export class AssetDeletionMigrationError extends Error {
  constructor() {
    super('Database belum diperbarui untuk penghapusan aset. Jalankan supabase-migrations/20261216_asset_deletion.sql di Supabase SQL Editor.');
    this.name = 'AssetDeletionMigrationError';
  }
}

export interface AssetDeletionResult {
  success: boolean;
  code?: string;
  message: string;
  deleted_count?: number;
}

export async function deleteAssetsPreservingHistory(assetIds: string[]) {
  const { data, error } = await supabaseAdmin.rpc('delete_assets_preserving_history', {
    p_asset_ids: assetIds,
  });
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') {
      console.error('Asset deletion RPC is missing; apply the asset deletion migration.', error);
      throw new AssetDeletionMigrationError();
    }
    throw error;
  }
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    !('success' in data) ||
    typeof data.success !== 'boolean' ||
    !('message' in data) ||
    typeof data.message !== 'string'
  ) {
    throw new Error('Respons penghapusan aset dari database tidak valid');
  }

  return {
    success: data.success,
    code: 'code' in data && typeof data.code === 'string' ? data.code : undefined,
    message: data.message,
    deleted_count:
      'deleted_count' in data && typeof data.deleted_count === 'number' ? data.deleted_count : undefined,
  };
}
