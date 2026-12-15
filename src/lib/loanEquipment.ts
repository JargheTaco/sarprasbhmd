const EQUIPMENT_TAG_REGEX = /\n*\[Perlengkapan:\s*([^\]]+)\]\s*$/i;

export function normalizeEquipmentText(value: unknown): string {
  if (typeof value === 'string') {
    return value
      .split(/[\n,;]+/)
      .map((item) => item.trim())
      .filter(Boolean)
      .join(', ');
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
      .join(', ');
  }
  return '';
}

export function extractEquipmentFromLoan(loan: {
  equipment_items?: string | null;
  purpose?: string | null;
}): { equipmentText: string; cleanPurpose: string } {
  const direct = normalizeEquipmentText(loan.equipment_items);
  const rawPurpose = loan.purpose || '';
  const match = rawPurpose.match(EQUIPMENT_TAG_REGEX);
  const fallback = match ? normalizeEquipmentText(match[1]) : '';
  const cleanPurpose = match ? rawPurpose.replace(EQUIPMENT_TAG_REGEX, '').trim() : rawPurpose;

  return {
    equipmentText: direct || fallback,
    cleanPurpose,
  };
}

export function appendEquipmentTag(purpose: string, equipmentText: string): string {
  const cleaned = purpose.replace(EQUIPMENT_TAG_REGEX, '').trim();
  if (!equipmentText) return cleaned;
  return `${cleaned}\n[Perlengkapan: ${equipmentText}]`;
}

export function formatLoanSummaryTitle(loan: {
  asset_id?: string | null;
  assets?: { name?: string | null; code?: string | null; category?: string | null; location?: string | null; specs?: string | null } | null;
  itemAssets?: Array<{ name?: string | null; code?: string | null }>;
  room_building?: string | null;
  room_name?: string | null;
  equipmentText?: string;
}): {
  asset_name: string;
  asset_code: string;
  asset_category: string;
  asset_location: string;
} {
  const dbAssetNames = [
    ...(loan.assets?.name ? [loan.assets.name] : []),
    ...(loan.itemAssets || []).map((item) => item.name).filter((n): n is string => Boolean(n)),
  ];
  const dbAssetCodes = [
    ...(loan.assets?.code ? [loan.assets.code] : []),
    ...(loan.itemAssets || []).map((item) => item.code).filter((c): c is string => Boolean(c)),
  ];

  const hasRoom = Boolean(loan.room_building && loan.room_name);
  const roomLabel = hasRoom ? `Ruangan ${loan.room_name}` : '';
  const roomCode = hasRoom ? `${loan.room_building} / ${loan.room_name}` : '';
  const eq = (loan.equipmentText || '').trim();

  if (dbAssetNames.length > 0) {
    return {
      asset_name: eq ? `${dbAssetNames.join(' + ')} (+ ${eq})` : dbAssetNames.join(' + '),
      asset_code: dbAssetCodes.join(' + ') || '-',
      asset_category: loan.assets?.category || 'VEHICLE',
      asset_location: loan.assets?.location || '-',
    };
  }

  if (hasRoom) {
    return {
      asset_name: eq ? `${roomLabel} (+ ${eq})` : roomLabel,
      asset_code: roomCode,
      asset_category: 'ROOM',
      asset_location: loan.room_building || '-',
    };
  }

  return {
    asset_name: eq ? `Perlengkapan: ${eq}` : 'Peminjaman Perlengkapan Sarpras',
    asset_code: 'PERLENGKAPAN',
    asset_category: 'EQUIPMENT',
    asset_location: 'Pool / Gudang Sarpras',
  };
}
