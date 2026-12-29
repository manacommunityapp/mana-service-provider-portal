import { Button, NotificationBanner } from '@manacommunityapp/ui-kit';
import { joinNames, type LoadProblems } from './loadProblems';

export function LoadProblemsBanner({ problems, onRetry }: { problems: LoadProblems; onRetry(): void }) {
  return (
    <>
      {problems.refused.length ? (
        <NotificationBanner variant="warning">
          Your account does not have permission to see {joinNames(problems.refused)}. Ask an administrator for access.
        </NotificationBanner>
      ) : null}
      {problems.broken.length ? (
        <NotificationBanner variant="error">
          <span className="flex flex-wrap items-center gap-3">
            Could not load {joinNames(problems.broken)}.
            <Button size="sm" variant="outline" onClick={onRetry}>Try again</Button>
          </span>
        </NotificationBanner>
      ) : null}
    </>
  );
}
