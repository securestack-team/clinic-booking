export class SessionLifecycle {
  snapshot(): number;
  begin(): number;
  isCurrent(generation: number): boolean;
  enqueue<T>(mutation: () => T | PromiseLike<T>): Promise<T>;
}
