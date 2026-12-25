import { fromShard } from "../../../_lib/appshard.js";
export const onRequestGet = (context) => fromShard(context, "j");
