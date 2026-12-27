import { handle } from "../../chat.mjs";

export const onRequest = (context) =>
  handle(context.request, context.env, {
    waitUntil: (job) => context.waitUntil(job),
  });
