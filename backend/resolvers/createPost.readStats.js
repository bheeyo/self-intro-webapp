import { util } from "@aws-appsync/utils";

export function request(ctx) {
  return {
    operation: "GetItem",
    key: util.dynamodb.toMapValues({ id: "cheer" }),
    consistentRead: true, // 방금 올린 exp를 바로 읽기 위해 강한 일관성 읽기
  };
}

export function response(ctx) {
  if (ctx.error) {
    util.error(ctx.error.message, ctx.error.type);
  }
  const exp = ctx.result && ctx.result.exp ? ctx.result.exp : 0;
  ctx.stash.trace.push({
    step: "READ_STATS",
    detail: `Stats GetItem (강한 일관성) → exp ${exp}`,
  });
  return { exp: exp };
}
