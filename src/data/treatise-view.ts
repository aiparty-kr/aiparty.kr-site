import type { Proposition } from "./treatise";

// Tractatus 번호의 단계: 1은 1단계, 1.1과 1.01은 2단계, 1.11과 5.011은 3단계입니다.
export const depthOf = (n: string) => (n.includes(".") ? 1 + Math.max(1, n.split(".")[1].replace(/^0+/, "").length) : 1);

// "…은 셋이다."처럼 아래 명제들을 하나씩 세겠다고 예고한 문장입니다.
const ENUMERATES = /(둘|셋|넷|다섯)이다\.$/;

// 첫 화면 축약본: 두 단계(1, 1.1, 1.01)까지 보여 줍니다.
// 나열을 예고한 2단계 명제는 그 아래 3단계 명제를 함께 보여 줘서 문장이 끊기지 않게 합니다.
export function abridge(items: Proposition[]): Proposition[] {
	const byNumber = new Map(items.map((item) => [item.n, item]));
	return items.filter((item) => {
		const depth = depthOf(item.n);
		if (depth <= 2) return true;
		if (depth !== 3) return false;
		const parent = byNumber.get(item.n.slice(0, -1));
		return parent !== undefined && depthOf(parent.n) === 2 && ENUMERATES.test(parent.text);
	});
}

export const anchorOf = (n: string) => `p-${n.replace(".", "-")}`;
