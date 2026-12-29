export const buildTagTree = (flatTags, type) => {
    const nodes = new Map(flatTags.map((tag) => [tag.id, {...tag, children: []}]));
    const tree = [];

    for (const node of nodes.values()) {
        const parent = nodes.get(node[`father${type}Id`]);
        if (parent) parent.children.push(node);
        else tree.push(node);
    }

    return tree;
};
