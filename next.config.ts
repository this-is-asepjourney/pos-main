const buildCpus = process.env.NEXT_BUILD_CPUS
  ? Number(process.env.NEXT_BUILD_CPUS)
  : undefined;

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  typescript: {
    ignoreBuildErrors: true,
  },
  ...(buildCpus && Number.isFinite(buildCpus) && buildCpus > 0
    ? {
        experimental: {
          cpus: buildCpus,
          workerThreads: false,
        },
      }
    : {}),
};

export default nextConfig;
