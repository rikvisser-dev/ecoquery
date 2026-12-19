// Checks that everyone who wrote the commits in a pull request has signed the
// Contributor Licence Agreement (CLA.md), and records signatures.
// `.github/workflows/cla.yml` runs it through actions/github-script, with this
// file taken from main, never from the pull request.

export const CLA_VERSION = "1.0";
export const CLA_URL =
	"https://github.com/rivi-software/ecoquery/blob/main/CLA.md";
export const SIGN_SENTENCE =
	"I have read the EcoQuery Contributor Licence Agreement and I agree to it.";
export const RECHECK_COMMAND = "recheck";
export const STATUS_CONTEXT = "CLA";
export const SIGNATURES_BRANCH = "cla-signatures";
export const SIGNATURES_PATH = "signatures.json";

/** People who own EcoQuery's copyright, or work for RIVI Software, don't sign. */
export const TEAM_LOGINS = new Set(["rikvisser-dev", "rivi-bot"]);

/** Marks the one comment the check keeps up to date on a pull request. */
const COMMENT_MARKER = "<!-- ecoquery-cla-check -->";
const WHITESPACE = /\s+/gu;
const TRAILING_PUNCTUATION = /[.!]+$/u;
const MAX_WRITE_ATTEMPTS = 3;

const normalise = (text) =>
	text
		.trim()
		.replaceAll(WHITESPACE, " ")
		.replace(TRAILING_PUNCTUATION, "")
		.toLowerCase();

/** A comment signs the CLA when it is the sentence alone, give or take case, spacing and a final full stop. */
export const isSignComment = (body) =>
	normalise(body ?? "") === normalise(SIGN_SENTENCE);

export const isRecheckComment = (body) =>
	normalise(body ?? "") === RECHECK_COMMAND;

const isBot = (user) => user.type === "Bot" || user.login.endsWith("[bot]");

/**
 * Who has to have signed for a pull request: its author and every commit
 * author, apart from bots and the team. Commits whose author email isn't
 * linked to a GitHub account can't be matched to a signature, so they come
 * back separately.
 */
export const contributorsOf = (pullRequest, commits) => {
	const people = new Map();
	const unlinked = [];
	const add = (user) => {
		if (!user || isBot(user) || TEAM_LOGINS.has(user.login)) {
			return;
		}
		people.set(user.id, { id: user.id, login: user.login });
	};
	add(pullRequest.user);
	for (const commit of commits) {
		if (commit.author) {
			add(commit.author);
		} else {
			unlinked.push({
				name: commit.commit.author?.name ?? "unknown",
				sha: commit.sha,
			});
		}
	}
	return { people: [...people.values()], unlinked };
};

/** Signatures are matched by account id, so they survive a renamed account. */
export const unsignedPeople = (people, signatures) => {
	const signed = new Set(signatures.map((signature) => signature.id));
	return people.filter((person) => !signed.has(person.id));
};

/** Adds a signature, unless that account has already signed. */
export const withSignature = (signatures, signature) =>
	signatures.some((existing) => existing.id === signature.id)
		? signatures
		: [...signatures, signature];

const plural = (count, one, many) => (count === 1 ? one : many);

export const statusFor = ({ missing, unlinked }) => {
	if (missing.length === 0 && unlinked.length === 0) {
		return { description: "Everyone has signed the CLA", state: "success" };
	}
	const parts = [];
	if (missing.length > 0) {
		parts.push(
			`${missing.length} ${plural(missing.length, "person", "people")} still to sign`
		);
	}
	if (unlinked.length > 0) {
		parts.push(
			`${unlinked.length} ${plural(unlinked.length, "commit", "commits")} not linked to GitHub`
		);
	}
	return { description: parts.join(", "), state: "failure" };
};

/** The comment on a pull request, or undefined when there's nothing to ask for. */
export const commentFor = ({ missing, unlinked }) => {
	if (missing.length === 0 && unlinked.length === 0) {
		return;
	}
	const lines = [
		COMMENT_MARKER,
		`Thank you for your pull request! Before we can merge it, everyone who wrote its commits needs to sign our [Contributor Licence Agreement](${CLA_URL}). You keep the copyright in your work; the agreement gives RIVI Software a licence to use it. You only sign once.`,
		"",
	];
	if (missing.length > 0) {
		lines.push(
			"To sign, read the agreement, then post this sentence as a comment on this pull request:",
			"",
			"```text",
			SIGN_SENTENCE,
			"```",
			"",
			`Still to sign: ${missing.map((person) => `@${person.login}`).join(", ")}`,
			""
		);
	}
	if (unlinked.length > 0) {
		lines.push(
			"These commits have an author email that isn't linked to a GitHub account, so we can't tell who wrote them. Add the email to your GitHub account, or rewrite the commits with an email that is linked to it:",
			"",
			...unlinked.map(
				(commit) => `- ${commit.sha.slice(0, 7)} by ${commit.name}`
			),
			""
		);
	}
	lines.push(
		`Signed already, or fixed a commit? Comment \`${RECHECK_COMMAND}\` to check again.`
	);
	return lines.join("\n");
};

const SIGNED_COMMENT = `${COMMENT_MARKER}\nEveryone who wrote these commits has signed the [Contributor Licence Agreement](${CLA_URL}). Thank you!`;

const isNotFound = (error) => error?.status === 404;
const isConflict = (error) => error?.status === 409 || error?.status === 422;

const readSignatures = async (github, repo) => {
	try {
		const { data } = await github.rest.repos.getContent({
			...repo,
			path: SIGNATURES_PATH,
			ref: SIGNATURES_BRANCH,
		});
		const text = Buffer.from(data.content, "base64").toString("utf-8");
		return { sha: data.sha, signatures: JSON.parse(text).signatures };
	} catch (error) {
		if (isNotFound(error)) {
			return { sha: undefined, signatures: [] };
		}
		throw error;
	}
};

const branchExists = async (github, repo) => {
	try {
		await github.rest.repos.getBranch({ ...repo, branch: SIGNATURES_BRANCH });
		return true;
	} catch (error) {
		if (isNotFound(error)) {
			return false;
		}
		throw error;
	}
};

const fileContent = (signatures) =>
	`${JSON.stringify({ claUrl: CLA_URL, signatures }, null, 2)}\n`;

/** Starts the signatures branch with no history, so it shares nothing with the code. */
const createBranch = async (github, repo, content, message) => {
	const { data: tree } = await github.rest.git.createTree({
		...repo,
		tree: [{ content, mode: "100644", path: SIGNATURES_PATH, type: "blob" }],
	});
	const { data: commit } = await github.rest.git.createCommit({
		...repo,
		message,
		parents: [],
		tree: tree.sha,
	});
	await github.rest.git.createRef({
		...repo,
		ref: `refs/heads/${SIGNATURES_BRANCH}`,
		sha: commit.sha,
	});
};

const writeSignatures = async (github, repo, { content, message, sha }) => {
	if (sha === undefined && !(await branchExists(github, repo))) {
		await createBranch(github, repo, content, message);
		return;
	}
	await github.rest.repos.createOrUpdateFileContents({
		...repo,
		branch: SIGNATURES_BRANCH,
		content: Buffer.from(content).toString("base64"),
		message,
		path: SIGNATURES_PATH,
		sha,
	});
};

/** Two people can sign at once: on a conflict, read the file again and retry. */
const saveSignature = async (github, repo, signature, attempt = 1) => {
	const { sha, signatures } = await readSignatures(github, repo);
	const updated = withSignature(signatures, signature);
	if (updated === signatures) {
		return;
	}
	try {
		await writeSignatures(github, repo, {
			content: fileContent(updated),
			message: `${signature.login} signed the CLA in #${signature.pullRequest}`,
			sha,
		});
	} catch (error) {
		if (!isConflict(error) || attempt >= MAX_WRITE_ATTEMPTS) {
			throw error;
		}
		await saveSignature(github, repo, signature, attempt + 1);
	}
};

const upsertComment = async (github, repo, issueNumber, body) => {
	const comments = await github.paginate(github.rest.issues.listComments, {
		...repo,
		issue_number: issueNumber,
		per_page: 100,
	});
	const existing = comments.find(
		(comment) =>
			comment.user?.login === "github-actions[bot]" &&
			comment.body?.startsWith(COMMENT_MARKER)
	);
	if (existing) {
		if (existing.body !== body) {
			await github.rest.issues.updateComment({
				...repo,
				body,
				comment_id: existing.id,
			});
		}
		return;
	}
	if (body !== SIGNED_COMMENT) {
		await github.rest.issues.createComment({
			...repo,
			body,
			issue_number: issueNumber,
		});
	}
};

const checkPullRequest = async ({ core, github, repo }, pullRequest) => {
	if (pullRequest.state !== "open") {
		return;
	}
	const commits = await github.paginate(github.rest.pulls.listCommits, {
		...repo,
		per_page: 100,
		pull_number: pullRequest.number,
	});
	const { people, unlinked } = contributorsOf(pullRequest, commits);
	const { signatures } = await readSignatures(github, repo);
	const result = { missing: unsignedPeople(people, signatures), unlinked };
	const status = statusFor(result);
	await github.rest.repos.createCommitStatus({
		...repo,
		context: STATUS_CONTEXT,
		description: status.description,
		sha: pullRequest.head.sha,
		state: status.state,
		target_url: CLA_URL,
	});
	await upsertComment(
		github,
		repo,
		pullRequest.number,
		commentFor(result) ?? SIGNED_COMMENT
	);
	core.info(`${pullRequest.html_url}: ${status.description}`);
};

const handleComment = async (tools, payload) => {
	const { comment, issue } = payload;
	if (!issue.pull_request) {
		return;
	}
	const signs = isSignComment(comment.body);
	if (!(signs || isRecheckComment(comment.body))) {
		return;
	}
	const { github, repo } = tools;
	if (signs && !isBot(comment.user)) {
		await saveSignature(github, repo, {
			claVersion: CLA_VERSION,
			comment: comment.html_url,
			id: comment.user.id,
			login: comment.user.login,
			pullRequest: issue.number,
			signedAt: comment.created_at,
		});
	}
	const { data: pullRequest } = await github.rest.pulls.get({
		...repo,
		pull_number: issue.number,
	});
	await checkPullRequest(tools, pullRequest);
};

/**
 * Signatures are checked on each pull request, so a merge group only has to
 * report the status that a required check waits for.
 */
const passMergeGroup = async ({ github, repo }, mergeGroup) => {
	await github.rest.repos.createCommitStatus({
		...repo,
		context: STATUS_CONTEXT,
		description: "Checked on each pull request",
		sha: mergeGroup.head_sha,
		state: "success",
		target_url: CLA_URL,
	});
};

export const run = async ({ context, core, github }) => {
	const tools = { core, github, repo: context.repo };
	switch (context.eventName) {
		case "pull_request_target": {
			await checkPullRequest(tools, context.payload.pull_request);
			break;
		}
		case "issue_comment": {
			await handleComment(tools, context.payload);
			break;
		}
		case "merge_group": {
			await passMergeGroup(tools, context.payload.merge_group);
			break;
		}
		default: {
			core.info(`Nothing to do for ${context.eventName}`);
		}
	}
};
