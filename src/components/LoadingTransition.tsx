import { useEffect, useState, type ReactNode } from 'react';
import FadeInContent from '@/components/FadeInContent';
import { useDelayedLoading } from '@/hooks/useDelayedLoading';

interface LoadingTransitionProps {
  loading: boolean;
  fallback: ReactNode;
  children?: ReactNode;
  delay?: number;
  minVisible?: number;
}

/**
 * Coordinates skeleton loading states with content transitions.
 *
 * - Fast loads never show the skeleton; content fades in once.
 * - Slow loads show the skeleton after a short delay, keep it visible briefly,
 *   then reveal the content without a second competing animation.
 * - Refreshes keep the previous content visible during the delay.
 */
export default function LoadingTransition({
  loading,
  fallback,
  children,
  delay,
  minVisible,
}: LoadingTransitionProps) {
  const showLoading = useDelayedLoading(loading, delay, minVisible);
  const [hasRenderedContent, setHasRenderedContent] = useState(!loading);
  const [skeletonShown, setSkeletonShown] = useState(false);

  useEffect(() => {
    if (loading || showLoading || hasRenderedContent) return;
    const timer = window.setTimeout(() => setHasRenderedContent(true), 0);
    return () => window.clearTimeout(timer);
  }, [loading, showLoading, hasRenderedContent]);

  useEffect(() => {
    if (!showLoading || skeletonShown) return;
    const timer = window.setTimeout(() => setSkeletonShown(true), 0);
    return () => window.clearTimeout(timer);
  }, [showLoading, skeletonShown]);

  if (showLoading) {
    return <FadeInContent key="loading">{fallback}</FadeInContent>;
  }

  if (loading && !hasRenderedContent) {
    return null;
  }

  return (
    <FadeInContent key="content" animateOnMount={!skeletonShown}>
      {children}
    </FadeInContent>
  );
}
