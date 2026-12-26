'use client';

import { Button } from '@repo/ui/components/button';
import { Card, CardContent } from '@repo/ui/components/card';
import { Label } from '@repo/ui/components/label';
import { Rating } from '@repo/ui/components/rating';
import { Textarea } from '@repo/ui/components/textarea';
import { useState } from 'react';

export function Pattern() {
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');

  return (
    <Card className="mx-auto w-full max-w-xs">
      <CardContent className="space-y-5">
        <div className="flex flex-col items-center gap-3">
          <h3 className="text-sm font-semibold">Write a Review</h3>
          <Rating rating={rating} onRatingChange={setRating} editable />
          {rating > 0 && (
            <p className="text-xs text-muted-foreground">
              {rating <= 2
                ? "We're sorry to hear that"
                : rating <= 3
                  ? 'Thanks for your feedback'
                  : 'Glad you enjoyed it!'}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="review-text" className="text-sm">
            Your review
          </Label>
          <Textarea
            id="review-text"
            value={review}
            onChange={(e) => setReview(e.target.value)}
            placeholder="Tell us what you think..."
            rows={3}
          />
        </div>

        <Button disabled={rating === 0} size="sm" className="w-full">
          Submit Review
        </Button>
      </CardContent>
    </Card>
  );
}
