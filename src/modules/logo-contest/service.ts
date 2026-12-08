import { createPhaseTransitionOps } from './phase-transitions';
import { createLogoContestContext, type LogoContestServiceDeps } from './service-shared';
import { createSubmissionOps } from './submission-ops';
import { createVotingAndScoringOps } from './voting-and-scoring';
import { createWorkspaceOps } from './workspace-loader';

export type { LogoContestServiceDeps };

/**
 * Creates the Logo Contest domain service enforcing the 9-phase state machine,
 * strict pre-publish anonymity, dual-session self-conflict guards, and immutable archives.
 */
export function createLogoContestService(deps?: LogoContestServiceDeps) {
  const ctx = createLogoContestContext(deps);
  const workspaceOps = createWorkspaceOps(ctx);
  const submissionOps = createSubmissionOps(ctx);
  const votingOps = createVotingAndScoringOps(ctx);
  const phaseOps = createPhaseTransitionOps(ctx, {
    disqualifyOverdueFinalist: submissionOps.disqualifyOverdueFinalist,
  });

  return {
    ...workspaceOps,
    ...submissionOps,
    ...votingOps,
    ...phaseOps,
  };
}

export type LogoContestService = ReturnType<typeof createLogoContestService>;

export const logoContestService: LogoContestService = createLogoContestService();
