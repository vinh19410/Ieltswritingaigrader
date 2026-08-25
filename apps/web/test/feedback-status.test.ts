import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  feedbackStatusBadgeVariant,
  feedbackStatusLabel,
  normalizeFeedbackStatus,
} from "../src/app/components/feedback-status.ts";

describe("feedback status helper", () => {
  it("normalizes missing status (deploy skew) to pending", () => {
    assert.equal(normalizeFeedbackStatus(undefined), "pending");
    assert.equal(normalizeFeedbackStatus("pending"), "pending");
    assert.equal(normalizeFeedbackStatus("processed"), "processed");
  });

  it("labels undefined and pending as chưa xử lý, processed as đã xử lý", () => {
    assert.equal(feedbackStatusLabel(undefined), "Chưa xử lý");
    assert.equal(feedbackStatusLabel("pending"), "Chưa xử lý");
    assert.equal(feedbackStatusLabel("processed"), "Đã xử lý");
  });

  it("maps badge variants with pending as outline and processed as default", () => {
    assert.equal(feedbackStatusBadgeVariant(undefined), "outline");
    assert.equal(feedbackStatusBadgeVariant("pending"), "outline");
    assert.equal(feedbackStatusBadgeVariant("processed"), "default");
  });
});
