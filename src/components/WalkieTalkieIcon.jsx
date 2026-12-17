// src/components/WalkieTalkieIcon.jsx

import React from "react";

export default function WalkieTalkieIcon({
    size = 24,
    strokeWidth = 1.7,
    className = "",
    ...props
}) {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            width={size}
            height={size}
            viewBox="0 0 32 32"
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
            aria-hidden="true"
            {...props}
        >
            {/* Antenna */}
            <path d="M11 9V2.5a1.5 1.5 0 0 1 3 0V9" />

            {/* Top controls */}
            <path d="M17 9V7" />
            <path d="M21 9V7" />

            {/* Main body */}
            <rect x="8" y="9" width="16" height="21" rx="3" />

            {/* Speaker grille */}
            <path d="M11.5 12h9" />
            <path d="M11.5 14.5h9" />
            <path d="M11.5 17h9" />

            {/* Display */}
            <rect x="11" y="20" width="10" height="5" rx="1.5" />

            {/* Display indicators */}
            <path d="M13.5 22v1" />
            <path d="M16 22v1" />
            <path d="M18.5 22h.5" />

            {/* Bottom buttons */}
            <path d="M11.5 27.5h3" />
            <path d="M17.5 27.5h3" />


        </svg>
    );
}