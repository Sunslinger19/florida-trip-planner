// Stands in for next/navigation in the one-file build, where there is no server to refresh from.
const router = { refresh() {} };
export const useRouter = () => router;
