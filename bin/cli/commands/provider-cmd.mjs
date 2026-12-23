export function registerProvider(program) {
  program
    .command("provider [subcommand]")
    .description("Manage provider connections (use 'providers' for the full interface)")
    .allowUnknownOption()
    .allowExcessArguments()
    .action(() => {
      console.log(`
  Use \`kernelroute providers\` for the full provider management interface:

    kernelroute providers available   — show provider catalog
    kernelroute providers list        — list configured connections
    kernelroute providers test <name> — test a provider connection
    kernelroute providers test-all    — test all active connections
    kernelroute providers validate    — validate local configuration
    kernelroute providers add <id>    — add an API-key connection
    kernelroute providers auth <id>   — start an existing OAuth flow
    kernelroute providers remove <id> — remove a connection (requires confirmation)
`);
    });
}
