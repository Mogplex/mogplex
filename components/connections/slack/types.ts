export type SlackInstallation = {
  teamId: string;
  teamName: string | null;
  botUserId: string;
  scopes: string[];
  installedAt: string;
  repoAgentEnabled: boolean;
  allowedSlackUserIds: string[] | null;
  monthlyRepoRunLimit: number | null;
};

export type SlackChannelLink = {
  id: string;
  channelId: string;
  channelName: string | null;
  repoId: string;
  createdAt: string;
};

export type SlackChannel = {
  id: string;
  name: string | null;
  isPrivate: boolean;
};
