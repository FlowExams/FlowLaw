import React from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { ChevronRight, Loader2 } from 'lucide-react';
import { useMobileSwipe } from '@/hooks/useMobileSwipe'; // Import the hook from global hooks

interface FlowSwipeableContainerProps {
    children: React.ReactNode;
    onNext: () => void;
    /** Whether the user is allowed to swipe to next (usually true only after answering) */
    canSwipeNext: boolean;
    /** Whether to explicitly disable the nav button. If not provided, defaults to !canSwipeNext. */
    disableNavButton?: boolean;
    /** Whether to show the bottom navigation button (mobile only) */
    showNavButton?: boolean;
    /** Label for the next button (e.g., "下一题", "完成") */
    nextLabel?: string;
    /** Whether next question is loading */
    isLoading?: boolean;
}

/**
 * A simplified swipe container for Flow Mode.
 * - Supports only "Next" (Left Swipe) logic.
 * - Renders a single "Next" button in the bottom portal.
 * - Infinite scroll feel.
 */
export function FlowSwipeableContainer({
    children,
    onNext,
    canSwipeNext,
    disableNavButton,
    showNavButton = true,
    nextLabel = '下一题',
    isLoading = false,
}: FlowSwipeableContainerProps) {
    // Tuning parameters
    const DEAD_ZONE = 20;
    const SWIPE_THRESHOLD = 80;

    const {
        onTouchStart: handleTouchStart,
        onTouchMove: handleTouchMove,
        onTouchEnd: handleTouchEnd,
        touchStartX,
        currentTouchX,
        isHorizontalSwipe,
        isSwiping
    } = useMobileSwipe({
        onSwipeLeft: () => {
            if (canSwipeNext) {
                onNext();
            }
        },
        onSwipeRight: () => {
            // No-op for Flow Mode (cannot go back)
        },
        threshold: SWIPE_THRESHOLD,
        deadZone: DEAD_ZONE
    });

    // Calculate offset for visual feedback
    const getOffset = () => {
        if (touchStartX === null || currentTouchX === null || !isHorizontalSwipe) return 0;

        const rawOffset = currentTouchX - touchStartX;
        const absOffset = Math.abs(rawOffset);

        if (absOffset <= DEAD_ZONE) return 0;

        const effectiveOffset = rawOffset > 0
            ? rawOffset - DEAD_ZONE
            : rawOffset + DEAD_ZONE;

        // Visual feedback based on direction
        if (effectiveOffset > 0) {
            // Right swipe (Back) - Blocked with resistance
            return effectiveOffset * 0.2;
        } else {
            // Left swipe (Next)
            if (canSwipeNext) {
                return effectiveOffset;
            } else {
                // Blocked with resistance if not allowed yet
                return effectiveOffset * 0.2;
            }
        }
    };

    const offset = getOffset();

    // Indicator Opacity
    const getRightIndicatorOpacity = () => {
        // Only show if we are pulling left (negative offset) and allowed to swipe
        if (offset >= 0 || !canSwipeNext) return 0;
        return Math.min(Math.abs(offset) / SWIPE_THRESHOLD, 1);
    };

    return (
        <div
            className="relative touch-pan-y"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
        >
            {/* Right Indicator (Next) */}
            {canSwipeNext && (
                <div
                    className="fixed right-0 top-1/2 -translate-y-1/2 z-10 flex flex-col items-center text-muted-foreground pointer-events-none pr-2"
                    style={{ opacity: getRightIndicatorOpacity() }}
                >
                    <ChevronRight className="h-6 w-6" />
                    <span className="text-xs">下一题</span>
                </div>
            )}

            {/* Content Area */}
            <div
                style={{
                    transform: `translateX(${offset}px)`,
                    transition: isSwiping ? 'none' : 'transform 0.3s ease-out',
                }}
            >
                {children}
            </div>

            {/* Mobile Bottom Button Portal */}
            {showNavButton && typeof document !== 'undefined' && createPortal(
                <div className="fixed bottom-0 left-0 right-0 px-4 py-3 sidebar-acrylic border-t border-border/50 z-[60] md:hidden">
                    <div className="flex gap-2 max-w-4xl mx-auto">
                        <Button
                            onClick={onNext}
                            disabled={(disableNavButton !== undefined ? disableNavButton : !canSwipeNext) || isLoading}
                            className="w-full h-11 text-sm font-medium transition-colors btn-primary"
                        >
                            {isLoading ? (
                                <>
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                    加载中...
                                </>
                            ) : (
                                <>
                                    {nextLabel}
                                    <ChevronRight className="h-4 w-4 ml-1.5" />
                                </>
                            )}
                        </Button>
                    </div>
                    <div className="h-safe-bottom" />
                </div>,
                document.body
            )}
        </div>
    );
}
