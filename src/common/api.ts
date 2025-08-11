export const getWorkItemData = async (id: number) => {
  console.log("Fetching work item:", id);
  return { id, title: "Sample Work Item" };
};
