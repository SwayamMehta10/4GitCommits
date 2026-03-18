import { getMockEventsForProvider } from "@/lib/live/mock-source-events";
import type { NormalizedSourceEvent } from "@/types/domain";

const SLACK_SCOPES = [
  "channels:read",
  "channels:history",
  "users:read",
  "chat:write",
  "chat:write.public",
].join(",");

type SlackOAuthResponse = {
  ok: boolean;
  access_token?: string;
  scope?: string;
  app_id?: string;
  bot_user_id?: string;
  team?: {
    id?: string;
    name?: string;
  };
  authed_user?: {
    id?: string;
  };
  error?: string;
};

type SlackChannel = {
  id: string;
  name: string;
  is_archived?: boolean;
};

type SlackMessage = {
  user?: string;
  text?: string;
  ts: string;
  thread_ts?: string;
  subtype?: string;
};

function getSlackClientId() {
  return process.env.SLACK_CLIENT_ID ?? "";
}

function getSlackClientSecret() {
  return process.env.SLACK_CLIENT_SECRET ?? "";
}

export function hasSlackOAuthEnv() {
  return Boolean(getSlackClientId() && getSlackClientSecret());
}

export function buildSlackRedirectUri(requestUrl: string) {
  const url = new URL(requestUrl);
  return `${url.protocol}//${url.host}/api/connect/slack/callback`;
}

export function buildSlackAuthorizeUrl(
  workspaceId: string,
  requestUrl: string
) {
  const url = new URL("https://slack.com/oauth/v2/authorize");
  url.searchParams.set("client_id", getSlackClientId());
  url.searchParams.set("scope", SLACK_SCOPES);
  url.searchParams.set("redirect_uri", buildSlackRedirectUri(requestUrl));
  url.searchParams.set("state", workspaceId);
  return url.toString();
}

export async function exchangeSlackCode(code: string, requestUrl: string) {
  const response = await fetch("https://slack.com/api/oauth.v2.access", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      code,
      client_id: getSlackClientId(),
      client_secret: getSlackClientSecret(),
      redirect_uri: buildSlackRedirectUri(requestUrl),
    }),
  });

  const json = (await response.json()) as SlackOAuthResponse;

  if (!response.ok || !json.ok || !json.access_token) {
    throw new Error(json.error ?? `Slack OAuth failed with ${response.status}`);
  }

  return {
    accessToken: json.access_token,
    scopes: json.scope?.split(",").filter(Boolean) ?? [],
    metadata: {
      teamId: json.team?.id,
      teamName: json.team?.name,
      botUserId: json.bot_user_id,
      appId: json.app_id,
      authedUserId: json.authed_user?.id,
    },
  };
}

async function readSlackJson<T>(
  path: string,
  accessToken: string,
  searchParams?: Record<string, string>
) {
  const url = new URL(`https://slack.com/api/${path}`);
  for (const [key, value] of Object.entries(searchParams ?? {})) {
    url.searchParams.set(key, value);
  }

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  const json = (await response.json()) as T & { ok?: boolean; error?: string };

  if (!response.ok || json.ok === false) {
    throw new Error(json.error ?? `Slack request failed at ${path}`);
  }

  return json;
}

export async function readSlackHistory(params: {
  workspaceId: string;
  accessToken: string;
  channelIds?: string[];
}) {
  const usersResponse = await readSlackJson<{
    members?: Array<{
      id?: string;
      deleted?: boolean;
      real_name?: string;
      profile?: {
        real_name?: string;
        display_name?: string;
      };
    }>;
  }>("users.list", params.accessToken);
  const userMap = new Map(
    (usersResponse.members ?? [])
      .filter((member): member is NonNullable<typeof member> => Boolean(member?.id))
      .map((member) => [
        member.id as string,
        member.profile?.real_name ?? member.profile?.display_name ?? member.real_name ?? member.id,
      ])
  );

  const channels =
    params.channelIds && params.channelIds.length > 0
      ? params.channelIds.map((id) => ({ id, name: id }))
      : (
          await readSlackJson<{ channels?: SlackChannel[] }>(
            "conversations.list",
            params.accessToken,
            {
              types: "public_channel",
              exclude_archived: "true",
              limit: "5",
            }
          )
        ).channels?.filter((channel) => !channel.is_archived) ?? [];

  const events: NormalizedSourceEvent[] = [];

  for (const channel of channels) {
    const history = await readSlackJson<{ messages?: SlackMessage[] }>(
      "conversations.history",
      params.accessToken,
      {
        channel: channel.id,
        limit: "20",
      }
    );

    for (const message of history.messages ?? []) {
      if (!message.text || message.subtype) {
        continue;
      }

      const timestamp = new Date(Number(message.ts.split(".")[0]) * 1000).toISOString();
      const actor = message.user ? userMap.get(message.user) ?? message.user : "Slack user";

      events.push({
        id: `slack-${channel.id}-${message.ts}`,
        workspaceId: params.workspaceId,
        provider: "slack",
        externalId: `${channel.id}-${message.ts}`,
        eventType: "slack_message",
        actorId: message.user,
        sourceTimestamp: timestamp,
        threadRef: message.thread_ts ?? message.ts,
        payload: {
          channel: channel.name.startsWith("#") ? channel.name : `#${channel.name}`,
          participants: [actor],
          tags: [],
          subject: `${channel.name} thread`,
          text: message.text,
        },
      });
    }
  }

  return events.sort(
    (left, right) =>
      new Date(left.sourceTimestamp).getTime() - new Date(right.sourceTimestamp).getTime()
  );
}

export async function seedSlackMockMessages(params: {
  workspaceId: string;
  accessToken: string;
  channelId: string;
}) {
  const seedEvents = getMockEventsForProvider(params.workspaceId, "slack");

  for (const event of seedEvents) {
    await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.accessToken}`,
      },
      body: JSON.stringify({
        channel: params.channelId,
        text: event.payload.text,
      }),
    });
  }

  return seedEvents.length;
}
