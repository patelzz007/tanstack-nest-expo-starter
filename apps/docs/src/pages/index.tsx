export default async function HomePage() {
  return (
    <div className="flex flex-col gap-2">
      <title>Docs</title>
      <h1 className="text-3xl font-semibold tracking-tight">Documentation</h1>
      <p className="text-muted-foreground">Project documentation goes here.</p>
    </div>
  );
}

export const getConfig = async () => {
  return {
    render: 'static',
  } as const;
};
