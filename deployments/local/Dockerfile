FROM node:26.13.0-bookworm-slim

RUN apt-get update && \
    apt-get install -y --no-install-recommends ca-certificates curl git openssh-client && \
    apt-get clean && rm -rf /var/lib/apt/lists/*

# Install Go
RUN curl -fsSL https://go.dev/dl/go1.25.7.linux-amd64.tar.gz | tar -C /usr/local -xz
ENV PATH="/usr/local/go/bin:${PATH}"

# Match the bind mount in web-dev-env's docker-compose override
# (../bitrise-workflow-editor:/bitrise/src) so host edits are live.
WORKDIR /bitrise/src

# Copy ONLY Go dependency files
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/root/.cache/go-build \
    --mount=type=cache,target=/go/pkg/mod \
    go mod download

# Copy ONLY npm dependency files
COPY package.json package-lock.json ./
# The private bitrise-yml-language-server package resolves to ssh://git@github.com/, which this fetches over HTTPS
# with the websitebot_github_token build secret (`--secret id=websitebot_github_token,env=WEBSITEBOT_GITHUB_TOKEN`).
# Not an ARG: BuildKit prints a RUN line with its ARGs filled in, and the image keeps them in its history.
RUN --mount=type=ssh \
    --mount=type=secret,id=websitebot_github_token \
    --mount=type=cache,target=/root/.npm \
    if [ -s /run/secrets/websitebot_github_token ]; then \
      export GIT_CONFIG_COUNT=2 \
        GIT_CONFIG_KEY_0=url.https://github.com/.insteadOf \
        GIT_CONFIG_VALUE_0=ssh://git@github.com/ \
        GIT_CONFIG_KEY_1=http.https://github.com/.extraHeader \
        GIT_CONFIG_VALUE_1="Authorization: Basic $(printf 'x-access-token:%s' "$(cat /run/secrets/websitebot_github_token)" | base64 -w 0)"; \
    fi; \
    npm ci

# NOW copy the rest of the source
COPY . .

# Build steps that use the source
RUN go install

# The website and proxy-handler containers reach this one as workflow-editor:4000
ENV BIND_HOST=0.0.0.0

CMD ["npm", "run", "start:website"]

EXPOSE 4000
