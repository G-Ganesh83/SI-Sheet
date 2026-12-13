import React, { useState } from "react";
import { sanitizeHttpUrl } from "../../utils/url";

const failedAvatarUrls = new Set<string>();

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  email?: string | null;
}

/**
 * Renders a user's avatar image with a deterministic initial fallback.
 * Caches failed URLs in memory so broken images are never retried repeatedly.
 */
export const UserAvatar: React.FC<UserAvatarProps> = ({ src, name, email }) => {
  const safeSrc = sanitizeHttpUrl(src);
  const trimmedSrc = safeSrc === "#" ? "" : safeSrc;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const initial = (name || email || "U").trim().charAt(0).toUpperCase() || "U";
  const shouldShowImage =
    Boolean(trimmedSrc) &&
    failedSrc !== trimmedSrc &&
    !failedAvatarUrls.has(trimmedSrc);

  if (!shouldShowImage) {
    return <span aria-hidden="true">{initial}</span>;
  }

  return (
    <img
      src={trimmedSrc}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => {
        failedAvatarUrls.add(trimmedSrc);
        setFailedSrc(trimmedSrc);
      }}
    />
  );
};
