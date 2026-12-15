import { useState, TouchEvent as ReactTouchEvent } from 'react';

interface SwipeInput {
    onSwipeLeft?: () => void;
    onSwipeRight?: () => void;
    threshold?: number;
    deadZone?: number;
    angleThreshold?: number;
}

export function useMobileSwipe({
    onSwipeLeft,
    onSwipeRight,
    threshold = 80,
    deadZone = 20,
    angleThreshold = 30
}: SwipeInput) {
    const [touchStartX, setTouchStartX] = useState<number | null>(null);
    const [touchStartY, setTouchStartY] = useState<number | null>(null);
    const [currentTouchX, setCurrentTouchX] = useState<number | null>(null);
    const [isSwiping, setIsSwiping] = useState(false);
    const [isHorizontalSwipe, setIsHorizontalSwipe] = useState<boolean | null>(null);

    // 计算原始偏移量
    const rawOffset = touchStartX !== null && currentTouchX !== null ? currentTouchX - touchStartX : 0;

    // 计算有效偏移量（考虑死区）
    const getEffectiveOffset = () => {
        if (!isSwiping || Math.abs(rawOffset) <= deadZone) return 0;

        return rawOffset > 0
            ? rawOffset - deadZone
            : rawOffset + deadZone;
    };

    const currentOffset = getEffectiveOffset();

    const onTouchStart = (e: ReactTouchEvent | React.TouchEvent) => {
        setTouchStartX(e.targetTouches[0].clientX);
        setTouchStartY(e.targetTouches[0].clientY);
        setCurrentTouchX(e.targetTouches[0].clientX);
        setIsSwiping(true);
        setIsHorizontalSwipe(null);
    };

    const onTouchMove = (e: ReactTouchEvent | React.TouchEvent) => {
        if (touchStartX === null || touchStartY === null) return;

        const currentX = e.targetTouches[0].clientX;
        const currentY = e.targetTouches[0].clientY;

        // 首次移动时判断滑动方向
        if (isHorizontalSwipe === null) {
            const deltaX = Math.abs(currentX - touchStartX);
            const deltaY = Math.abs(currentY - touchStartY);

            // 需要一定距离才能判断方向
            if (deltaX > 10 || deltaY > 10) {
                const angle = Math.atan2(deltaY, deltaX) * (180 / Math.PI);
                const isHorizontal = angle < angleThreshold;
                setIsHorizontalSwipe(isHorizontal);

                // 如果是竖向滑动，则此次交互不再处理横向逻辑
                if (!isHorizontal) {
                    setIsSwiping(false);
                }
            }
        }

        // 只有横向滑动才更新位置
        if (isHorizontalSwipe) {
            if (e.cancelable) {
                e.preventDefault();
            }
            setCurrentTouchX(currentX);
        }
    };

    const onTouchEnd = () => {
        if (touchStartX !== null && currentTouchX !== null && isHorizontalSwipe) {
            const swipeDistance = touchStartX - currentTouchX; // Positive = Left Swipe

            if (swipeDistance > threshold && onSwipeLeft) {
                onSwipeLeft();
            } else if (swipeDistance < -threshold && onSwipeRight) {
                onSwipeRight();
            }
        }

        reset();
    };

    const reset = () => {
        setTouchStartX(null);
        setTouchStartY(null);
        setCurrentTouchX(null);
        setIsSwiping(false);
        setIsHorizontalSwipe(null);
    };

    return {
        onTouchStart,
        onTouchMove,
        onTouchEnd,
        currentOffset,
        isSwiping,
        isHorizontalSwipe,
        touchStartX,
        currentTouchX
    };
}
