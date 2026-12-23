/*! Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved. */
/*! SPDX-License-Identifier: MIT-0 */

// Unit tests of the sample Lambda's recipient logic. fetch is mocked, and the
// SigV4 signer reads fake credentials from the environment, so no request
// leaves the machine.

import * as assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

// The handler reads its settings when the module loads.
process.env.MESSAGE_API = "https://example.execute-api.us-east-1.amazonaws.com/prod/message";
process.env.POWERTOOLS_LOG_LEVEL = "SILENT";
process.env.AWS_REGION ??= "us-east-1";
process.env.AWS_ACCESS_KEY_ID = "AKIDEXAMPLE";
process.env.AWS_SECRET_ACCESS_KEY = "fake-secret-for-tests";
delete process.env.AWS_SESSION_TOKEN;
// A profile would win over the fake keys and read the developer's own credentials.
delete process.env.AWS_PROFILE;

const { handler } = await import("../lib/application.sample.mjs");

let fetchMock;

beforeEach(() => {
  fetchMock = mock.method(globalThis, "fetch", async () => new Response("{}", { status: 200 }));
});

afterEach(() => {
  mock.restoreAll();
});

/**
 * Builds the event the Process integration request template sends.
 *
 * @param {any} body the request body the caller sent.
 * @param {string | undefined} userId the caller's sub claim, as the template sets it.
 * @returns {any} the invocation event.
 */
function processEvent(body, userId) {
  const event = { body: JSON.stringify(body) };
  if (userId !== undefined) event.userId = userId;
  return event;
}

test("sends the message to the caller from the event, ignoring a userId in the body", async () => {
  const response = await handler(
    processEvent({ message: "hello", wait: 0, userId: "someone-else" }, "caller-sub"),
  );

  assert.equal(response.statusCode, 200);
  assert.equal(fetchMock.mock.callCount(), 1);
  const [, request] = fetchMock.mock.calls[0].arguments;
  assert.deepEqual(JSON.parse(request.body), { userId: "caller-sub", message: "hello" });
});

test("an empty userId from the template is rejected and nothing is sent", async () => {
  const response = await handler(processEvent({ message: "hello", wait: 0 }, ""));

  assert.equal(response.statusCode, 400);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("a missing userId is rejected and nothing is sent", async () => {
  const response = await handler(
    processEvent({ message: "hello", wait: 0, userId: "someone-else" }, undefined),
  );

  assert.equal(response.statusCode, 400);
  assert.equal(fetchMock.mock.callCount(), 0);
});
