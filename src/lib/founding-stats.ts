export const REGIONS = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'] as const;

export const OCCUPATION_GROUPS = ['무직·구직', '개발·IT', '창업·경영', '투자·금융', '전문직·연구', '학생', '창작·미디어', '직장인', '프리랜서', '기타'] as const;
export const AGE_GROUPS = ['10대', '20대', '30대', '40대', '50대', '60대 이상', '미상'] as const;

export interface RegionStat { region: string; count: number }
export interface GroupStat { group: string; count: number }
export interface FoundingStats { total: number; regions: RegionStat[]; occupations: GroupStat[]; ages: GroupStat[]; updated_at: string }

// Occupation and age breakdowns are optional so the page keeps working against an older database function.
function parseGroups(value: unknown, allowed: readonly string[], total: number): GroupStat[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new Error('Invalid groups');
  const seen = new Set<string>();
  const rows = value.map((row: GroupStat) => {
    if (!row || !allowed.includes(row.group) || seen.has(row.group)
      || !Number.isSafeInteger(row.count) || row.count < 0) throw new Error('Invalid group');
    seen.add(row.group);
    return { group: row.group, count: row.count };
  });
  if (rows.length && rows.reduce((sum, row) => sum + row.count, 0) !== total) throw new Error('Incomplete groups');
  return rows;
}

// Reject incomplete or inconsistent aggregates instead of displaying a misleading total.
export function parseFoundingStats(value: unknown): FoundingStats {
  if (!value || typeof value !== 'object') throw new Error('Invalid statistics');
  const data = value as FoundingStats;
  if (!Number.isSafeInteger(data.total) || data.total < 0 || !Array.isArray(data.regions)
    || typeof data.updated_at !== 'string' || !Number.isFinite(Date.parse(data.updated_at))) {
    throw new Error('Invalid statistics');
  }
  const seen = new Set<string>();
  const regions = data.regions.map((row) => {
    if (!row || ![...REGIONS, '기타'].includes(row.region) || seen.has(row.region)
      || !Number.isSafeInteger(row.count) || row.count < 0) throw new Error('Invalid region');
    seen.add(row.region);
    return { region: row.region, count: row.count };
  });
  if (!REGIONS.every((region) => seen.has(region))
    || regions.reduce((sum, row) => sum + row.count, 0) !== data.total) throw new Error('Incomplete statistics');
  const occupations = parseGroups((data as { occupations?: unknown }).occupations, OCCUPATION_GROUPS, data.total);
  const ages = parseGroups((data as { ages?: unknown }).ages, AGE_GROUPS, data.total);
  return { total: data.total, regions, occupations, ages, updated_at: data.updated_at };
}

export function regionPercentage(count: number, total: number): number {
  return total === 0 ? 0 : count / total * 100;
}

export function sortRegions(regions: RegionStat[], order: string): RegionStat[] {
  return [...regions].sort((a, b) => order === 'count'
    ? b.count - a.count || a.region.localeCompare(b.region, 'ko')
    : a.region.localeCompare(b.region, 'ko'));
}
