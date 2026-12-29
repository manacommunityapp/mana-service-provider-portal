export interface LoadProblems {
  /** Names of the parts that did not load. */
  failed: ReadonlySet<string>;
  /** Parts the server refused, because this account lacks the permission. */
  refused: string[];
  /** Parts that failed for any other reason and may work on another try. */
  broken: string[];
}

export const NO_PROBLEMS: LoadProblems = { failed: new Set(), refused: [], broken: [] };

function isRefusal(reason: unknown): boolean {
  return typeof reason === 'object' && reason !== null && (reason as { status?: unknown }).status === 403;
}

/** Sorts the results of Promise.allSettled into parts that were refused and parts that broke. `names` follows the same order. */
export function findLoadProblems(names: string[], results: PromiseSettledResult<unknown>[]): LoadProblems {
  const refused: string[] = [];
  const broken: string[] = [];
  results.forEach((result, index) => {
    if (result.status === 'rejected') (isRefusal(result.reason) ? refused : broken).push(names[index]);
  });
  return { failed: new Set([...refused, ...broken]), refused, broken };
}

/** "bills", "bills and polls", "bills, polls and surveys" */
export function joinNames(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** A count, or "Unavailable" when one of the parts it depends on did not load. */
export function countOf(problems: LoadProblems, value: number | string, ...parts: string[]): number | string {
  return parts.some((part) => problems.failed.has(part)) ? 'Unavailable' : value;
}

/**
 * For loads started together: each keeps its own fallback when it fails, and the failures are remembered by name,
 * so that an empty list on the page can be told apart from one that did not load.
 */
export function trackLoads() {
  const names: string[] = [];
  const results: PromiseSettledResult<unknown>[] = [];
  return {
    load<T, F>(name: string, request: Promise<T>, fallback: F): Promise<T | F> {
      return request.catch((reason: unknown) => {
        names.push(name);
        results.push({ status: 'rejected', reason });
        return fallback;
      });
    },
    problems: (): LoadProblems => findLoadProblems(names, results),
  };
}
