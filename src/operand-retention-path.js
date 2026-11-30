// One current graph parent per structural operand forms a rooted forest.
// Its root is a real ancestor the retirement walk can try first. A link-cut
// tree keeps that query and parent replacement amortized logarithmic even
// when successive edits replace opposite ends of a long history.
export class OperandRetentionPath {
    constructor(value) { this.value = value }

    link(parent) {
        if (this.owner || parent.root() === this) return
        this.expose()
        this.up = this.owner = parent
    }

    cut() {
        this.expose()
        this.left.up = undefined
        this.left = this.owner = undefined
    }

    root() {
        this.expose()
        let root = this
        while (root.left) root = root.left
        root.splay()
        return root
    }

    // Expose the root-to-node path as one splay tree, in ancestor order.
    // The detached right subtree keeps its path-parent through its up link.
    expose() {
        let previous
        for (let node = this; node; node = node.up) {
            node.splay()
            node.right = previous
            previous = node
        }
        this.splay()
    }

    splay() {
        while (this.isChild()) {
            const parent = this.up
            if (parent.isChild()) {
                if ((parent.left === this) === (parent.up.left === parent)) parent.rotate()
                else this.rotate()
            }
            this.rotate()
        }
    }

    isChild() { return this.up && (this.up.left === this || this.up.right === this) }

    rotate() {
        const parent = this.up, above = parent.up
        if (above?.left === parent) above.left = this
        else if (above?.right === parent) above.right = this
        if (parent.left === this) {
            parent.left = this.right
            if (parent.left) parent.left.up = parent
            this.right = parent
        } else {
            parent.right = this.left
            if (parent.right) parent.right.up = parent
            this.left = parent
        }
        this.up = above
        parent.up = this
    }
}
