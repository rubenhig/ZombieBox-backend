// Hook: Before Matchmaker Add

export function beforeMatchmakerAdd(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  data: nkruntime.MatchmakerAdd
): nkruntime.MatchmakerAdd {
  const userId = ctx.userId;

  logger.info('[Hook:beforeMatchmakerAdd] Player attempting to join matchmaker', {
    userId,
    query: data.query,
    minCount: data.minCount,
    maxCount: data.maxCount,
  });

  // STUB: Basic validation only
  // In Phase 3, add:
  // - Ban check
  // - Skill tier enrichment
  // - Region validation

  // Validate player count
  if (data.minCount < 2 || data.maxCount > 4) {
    throw new Error('Invalid player count: must be between 2 and 4');
  }

  // Add timestamp property
  if (!data.numericProperties) {
    data.numericProperties = {};
  }
  data.numericProperties['joined_at'] = Date.now();

  logger.info('[Hook:beforeMatchmakerAdd] Validation passed', {
    userId,
  });

  return data;
}
