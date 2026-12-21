import { createApp } from "./app";

export default createApp({
  now: () => new Date(),
  fetch: (input, init) => fetch(input, init),
});
