import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const name = ctx.args.name.trim();
  const message = ctx.args.message.trim();

  // 2차 검증: 화면을 거치지 않고 API를 직접 호출해도 막히도록
  if (name.length < 1 || name.length > 20) {
    util.error("이름은 1~20자여야 합니다.", "ValidationError");
  }
  if (message.length < 1 || message.length > 200) {
    util.error("메시지는 1~200자여야 합니다.", "ValidationError");
  }

  const post = {
    id: util.autoId(),
    createdAt: util.time.nowISO8601(),
    name: name,
    message: message,
  };

  ctx.stash.post = post;
  ctx.stash.trace = [
    {
      step: "VALIDATE",
      detail: `통과 (이름 ${name.length}자, 메시지 ${message.length}자)`,
    },
  ];

  // 글 저장 + 응원 EXP 증가를 하나의 트랜잭션으로 (둘 다 성공하거나 둘 다 실패)
  return {
    operation: "TransactWriteItems",
    transactItems: [
      {
        table: "Guestbook",
        operation: "PutItem",
        key: util.dynamodb.toMapValues({
          id: post.id,
          createdAt: post.createdAt,
        }),
        attributeValues: util.dynamodb.toMapValues({
          type: "POST",
          name: name,
          message: message,
        }),
      },
      {
        table: "Stats",
        operation: "UpdateItem",
        key: util.dynamodb.toMapValues({ id: "cheer" }),
        update: {
          expression: "ADD exp :inc",
          expressionValues: util.dynamodb.toMapValues({ ":inc": 10 }),
        },
      },
    ],
  };
}

export function response(ctx) {
  if (ctx.error) {
    util.error(ctx.error.message, ctx.error.type);
  }
  ctx.stash.trace.push({
    step: "TRANSACT_WRITE",
    detail: "Guestbook PutItem + Stats ADD exp 10 (한 트랜잭션)",
  });
  return ctx.stash.post;
}
