class SessionLifecycle {
  constructor() {
    this.generation = 0;
    this.mutations = Promise.resolve();
  }

  snapshot() {
    return this.generation;
  }

  begin() {
    this.generation += 1;
    return this.generation;
  }

  isCurrent(generation) {
    return generation === this.generation;
  }

  enqueue(mutation) {
    const operation = this.mutations.then(mutation, mutation);
    this.mutations = operation.then(() => undefined, () => undefined);
    return operation;
  }
}

module.exports = { SessionLifecycle };
