"use client";

import { Rating } from "@repo/ui/components/rating";
import { useState, type ReactElement } from "react";
import { toast } from "sonner";

export function Pattern(): ReactElement {
  const [productRating, setProductRating] = useState(0);

  const handleRatingChange = (rating: number) => {
    setProductRating(rating);

    toast.success(`Rated ${rating} out of 5`);
  };

  return (
    <div className="space-y-8">
      <Rating
        aria-label="Product rating"
        rating={productRating}
        editable={true}
        onRatingChange={handleRatingChange}
        showValue={true}
      />
    </div>
  );
}
