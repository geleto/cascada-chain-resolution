import assert from "node:assert/strict"
import { run } from "./array-pilot/routes.mjs"

describe("pure Array pilot", function () {
    this.timeout(30000)

    it("checks a moving write through every applicable reader order", () => {
        const {output}=run("./compare.mjs",["moving-set-0-0-J"],"pilot-smoke",
            ["lower","transfer","evaluate","project"])
        const {summary}=JSON.parse(output)
        assert.equal(summary.orders,36)
        assert.equal(summary.open,18)
        assert.equal(summary.variants,9)
    })
})
