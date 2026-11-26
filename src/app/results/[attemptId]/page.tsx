import { getAttemptReview } from "@/lib/data/attempt-review";
import { AttemptReviewView } from "./AttemptReviewView";
import { LocalAttemptReview } from "./LocalAttemptReview";
import { Card, LinkButton } from "@/components/ui";
import { SUPABASE_ENABLED } from "@/lib/supabase/env";

// Per-attempt "Review answers" page.
//
//   * Supabase enabled -> DB-backed rail: server-fetches the review rows via
//     the attempt_review RPC (never the answer key — see
//     src/lib/data/attempt-review.ts) and hands off to the client view for
//     the mistakes/all filter.
//   * Supabase disabled -> local/offline rail: the attempt lives in
//     localStorage, which a server component cannot read, so this renders a
//     client component that looks the id up client-side instead (see
//     LocalAttemptReview.tsx).
export default async function AttemptReviewPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;

  if (!SUPABASE_ENABLED) {
    return <LocalAttemptReview attemptId={attemptId} />;
  }

  const review = await getAttemptReview(attemptId);

  if (!review.ok) {
    if (review.reason === "not-db-backed") {
      return (
        <Card className="mx-auto max-w-md text-center">
          <h1 className="text-lg font-bold text-slate-900">Review isn’t here</h1>
          <p className="mt-2 text-sm text-slate-600">
            Review is available inside the test itself.
          </p>
          <LinkButton href="/results" variant="secondary" className="mt-4">
            Back to results
          </LinkButton>
        </Card>
      );
    }

    return (
      <Card className="mx-auto max-w-md text-center">
        <h1 className="text-lg font-bold text-slate-900">Can’t open this review</h1>
        <p className="mt-2 text-sm text-slate-600">
          {review.reason === "not-reviewable"
            ? "This attempt isn’t available to review right now."
            : review.error ?? "Something went wrong. Please try again."}
        </p>
        <LinkButton href="/results" variant="secondary" className="mt-4">
          Back to results
        </LinkButton>
      </Card>
    );
  }

  return (
    <AttemptReviewView
      testTitle={review.testTitle}
      submittedAt={review.submittedAt}
      scoreEarned={review.scoreEarned}
      scoreTotal={review.scoreTotal}
      pendingReview={review.pendingReview}
      questions={review.questions}
    />
  );
}
