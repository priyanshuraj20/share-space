export default function BrandLogo({ className = 'h-6 w-6' }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="#4F46E5" />
      <path
        d="M9 13.5C9 11.0147 11.0147 9 13.5 9H19.5M19.5 9L17 6.5M19.5 9L17 11.5"
        stroke="white"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M23 18.5C23 20.9853 20.9853 23 18.5 23H12.5M12.5 23L15 20.5M12.5 23L15 25.5"
        stroke="#C7D2FE"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
