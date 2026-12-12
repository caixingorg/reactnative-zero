desc "Validate public release configuration without signing or distributing"
lane :preview do
  channel = ENV.fetch("APP_CHANNEL", "official")
  UI.user_error!("Invalid channel") unless channel.match?(/\A[a-z0-9][a-z0-9_-]{0,31}\z/i)
  Dir.chdir(File.expand_path("..", __dir__)) do
    sh("APP_VARIANT=production pnpm exec expo config --type public >/dev/null")
  end
  UI.message("Validated configuration for #{channel}. No distribution performed.")
end
