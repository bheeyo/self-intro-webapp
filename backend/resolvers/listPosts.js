import { util } from "@aws-appsync/utils";

export function request(ctx) {
  // 한 번에 읽는 개수 제한: API 키가 공개되므로 최대 20개까지만
  let limit = ctx.args.limit || 10;
  if (limit > 20) limit = 20;
  if (limit < 1) limit = 1;

  const req = {
    operation: "Query",
    index: "byType",
    query: {
      // type은 DynamoDB 예약어라서 #type으로 바꿔 씀
      expression: "#type = :type",
      expressionNames: { "#type": "type" },
      expressionValues: util.dynamodb.toMapValues({ ":type": "POST" }),
    },
    scanIndexForward: false, // createdAt 내림차순 = 최신순
    limit: limit,
  };

  if (ctx.args.nextToken) {
    req.nextToken = ctx.args.nextToken;
  }
  return req;
}

export function response(ctx) {
  if (ctx.error) {
    util.error(ctx.error.message, ctx.error.type);
  }
  return {
    items: ctx.result.items,
    nextToken: ctx.result.nextToken,
  };
}
