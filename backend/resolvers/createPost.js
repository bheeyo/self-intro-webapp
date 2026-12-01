export function request(ctx) {
  return {};
}

export function response(ctx) {
  return {
    post: ctx.stash.post,
    stats: ctx.prev.result,
    trace: ctx.stash.trace,
  };
}
