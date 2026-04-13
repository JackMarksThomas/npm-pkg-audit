const raw = process.env.MOCK_NPM_LATEST_MAP ?? '{}';
const latestMap = JSON.parse(raw);

globalThis.fetch = async (url) => {
  const pkgName = decodeURIComponent(String(url).split('/').pop() ?? '');
  const entry = latestMap[pkgName];

  if (!entry) {
    return {
      ok: false,
      status: 404,
      async json() {
        return {};
      },
    };
  }

  if (entry.httpStatus) {
    return {
      ok: false,
      status: entry.httpStatus,
      async json() {
        return {};
      },
    };
  }

  return {
    ok: true,
    status: 200,
    async json() {
      return { 'dist-tags': { latest: entry.latest } };
    },
  };
};
